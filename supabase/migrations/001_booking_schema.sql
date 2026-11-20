-- =====================================================================
-- TEA N BEAUTY - Booking schema (Phase 2)
-- Run once in Supabase: SQL Editor > New query > paste > Run
-- Timezone: Australia/Melbourne. Every timestamp is stored in UTC (timestamptz).
-- All booking writes go through the Next.js SERVER using the service_role key.
-- Browsers never write to these tables directly.
-- =====================================================================

create extension if not exists btree_gist;

-- ---------------------------------------------------------------------
-- 1. SETTINGS (single row). Real client details are changed here later.
-- ---------------------------------------------------------------------
create table site_settings (
  id                        int primary key default 1 check (id = 1),
  timezone                  text not null default 'Australia/Melbourne',
  buffer_minutes            int  not null default 10,   -- gap after every booking
  slot_interval_minutes     int  not null default 15,   -- slot start times every 15 min
  min_notice_minutes        int  not null default 120,  -- no bookings starting within 2 hours
  max_advance_days          int  not null default 60,   -- how far ahead customers can book
  cancellation_cutoff_hours int  not null default 24,   -- free cancel/modify until this many hours before
  hold_minutes              int  not null default 10,   -- slot reserved while customer fills details
  allow_guest_booking       boolean not null default true,
  max_services_per_booking  int  not null default 6
);
insert into site_settings default values;

-- ---------------------------------------------------------------------
-- 2. SERVICES
-- ---------------------------------------------------------------------
create table service_categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  sort_order int not null default 0
);

create table services (
  id                      uuid primary key default gen_random_uuid(),
  category_id             uuid not null references service_categories(id),
  slug                    text not null unique,
  name                    text not null,
  description             text not null default '',
  duration_min            int  not null,
  duration_max            int  not null,
  block_minutes           int  not null,          -- time blocked in the calendar (longest value)
  price_cents             int,                    -- AUD cents, null = "Price TBC"
  requires_online_payment boolean not null default false,
  requires_safety_check   boolean not null default false,  -- allergy / patch test questions
  is_active               boolean not null default true,
  sort_order              int not null default 0,
  check (duration_max >= duration_min),
  check (block_minutes > 0)
);

create table service_options (
  id                      uuid primary key default gen_random_uuid(),
  service_id              uuid not null references services(id) on delete cascade,
  label                   text not null,
  price_adjustment_cents  int not null default 0,
  duration_adjustment_min int not null default 0,
  sort_order              int not null default 0
);

-- ---------------------------------------------------------------------
-- 3. STAFF AND AVAILABILITY
-- ---------------------------------------------------------------------
create table staff (
  id        uuid primary key default gen_random_uuid(),
  name      text not null,
  bio       text,
  photo_url text,
  is_active boolean not null default true
);

create table staff_services (
  staff_id   uuid not null references staff(id) on delete cascade,
  service_id uuid not null references services(id) on delete cascade,
  primary key (staff_id, service_id)
);

-- weekday uses ISO numbers: 1 = Monday ... 7 = Sunday. No row = closed that day.
-- Times are local Melbourne wall-clock times.
create table business_hours (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid not null references staff(id) on delete cascade,
  weekday    int  not null check (weekday between 1 and 7),
  open_time  time not null,
  close_time time not null,
  unique (staff_id, weekday),
  check (close_time > open_time)
);

-- Holidays, leave, blocked time. staff_id null = whole salon closed.
create table time_off (
  id       uuid primary key default gen_random_uuid(),
  staff_id uuid references staff(id) on delete cascade,
  start_at timestamptz not null,
  end_at   timestamptz not null,
  reason   text,
  check (end_at > start_at)
);

-- ---------------------------------------------------------------------
-- 4. CUSTOMER PROFILES (linked to Supabase Auth, used from step 2B)
-- ---------------------------------------------------------------------
create table profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  first_name        text,
  last_name         text,
  email             text,
  mobile            text,
  marketing_consent boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 5. BOOKINGS
-- ---------------------------------------------------------------------
create type booking_status as enum
  ('held', 'confirmed', 'completed', 'cancelled', 'no_show', 'expired');

create table bookings (
  id              uuid primary key default gen_random_uuid(),
  reference       text not null unique
                    default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  profile_id      uuid references profiles(id) on delete set null,  -- null = guest booking
  staff_id        uuid not null references staff(id),
  start_at        timestamptz not null,
  end_at          timestamptz not null,
  blocked_until   timestamptz not null,       -- end_at + buffer (the 10 minute gap)
  status          booking_status not null default 'held',
  hold_expires_at timestamptz,
  manage_token    uuid not null default gen_random_uuid(),  -- secret for guest view/cancel links
  guest_name      text,
  guest_email     text,
  guest_mobile    text,
  notes           text,
  allergy_notes   text,
  safety_consent  boolean not null default false,
  total_cents     int not null default 0,
  cancelled_at    timestamptz,
  cancel_reason   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (end_at > start_at),
  check (blocked_until >= end_at)
);

-- THE SAFETY NET: the database itself refuses overlapping bookings for the same
-- staff member. blocked_until already includes the 10 minute gap, so a booking
-- can never start inside another booking's gap either.
alter table bookings
  add constraint no_overlapping_bookings
  exclude using gist (
    staff_id with =,
    tstzrange(start_at, blocked_until) with &&
  )
  where (status in ('held', 'confirmed'));

create index bookings_profile_idx on bookings (profile_id, start_at desc);
create index bookings_start_idx   on bookings (start_at);

-- Snapshot of what was booked (name/price copied so later edits do not rewrite history)
create table booking_items (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references bookings(id) on delete cascade,
  service_id   uuid not null references services(id),
  option_id    uuid references service_options(id),
  service_name text not null,
  option_label text,
  price_cents  int not null default 0,
  block_minutes int not null
);

-- ---------------------------------------------------------------------
-- 6. FUNCTIONS
-- ---------------------------------------------------------------------

-- Free slots that were held but never confirmed
create or replace function expire_stale_holds()
returns void
language sql
security definer
set search_path = public
as $$
  update bookings
     set status = 'expired', updated_at = now()
   where status = 'held' and hold_expires_at < now();
$$;

-- Validates the chosen services/options and totals duration + price.
-- p_items example: [{"service_id":"...","option_id":"..."}, {"service_id":"..."}]
create or replace function quote_booking(p_items jsonb)
returns table (block_minutes int, total_cents int, service_ids uuid[])
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s       site_settings%rowtype;
  it      jsonb;
  svc     services%rowtype;
  v_has   boolean;
  v_opt   uuid;
  v_adj_p int;
  v_adj_m int;
  b       int := 0;
  t       int := 0;
  ids     uuid[] := '{}';
begin
  select * into s from site_settings where id = 1;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'no_services';
  end if;
  if jsonb_array_length(p_items) > s.max_services_per_booking then
    raise exception 'too_many_services';
  end if;

  for it in select * from jsonb_array_elements(p_items) loop
    select * into svc from services
     where id = (it->>'service_id')::uuid and is_active;
    if not found then raise exception 'invalid_service'; end if;
    if svc.id = any(ids) then raise exception 'duplicate_service'; end if;

    select exists (select 1 from service_options so where so.service_id = svc.id) into v_has;
    v_opt   := nullif(it->>'option_id', '')::uuid;
    v_adj_p := 0;
    v_adj_m := 0;

    if v_opt is not null then
      select so.price_adjustment_cents, so.duration_adjustment_min
        into v_adj_p, v_adj_m
        from service_options so
       where so.id = v_opt and so.service_id = svc.id;
      if not found then raise exception 'invalid_option'; end if;
    elsif v_has then
      raise exception 'option_required';
    end if;

    b   := b + svc.block_minutes + v_adj_m;
    t   := t + coalesce(svc.price_cents, 0) + v_adj_p;
    ids := ids || svc.id;
  end loop;

  return query select b, t, ids;
end;
$$;

-- Returns every start time that is genuinely free on a Melbourne calendar date.
-- p_block_minutes = total block time of the chosen services (from quote_booking).
create or replace function get_available_slots(
  p_date          date,
  p_block_minutes int,
  p_staff_id      uuid   default null,
  p_service_ids   uuid[] default null
)
returns table (staff_id uuid, slot_start timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s     site_settings%rowtype;
  v_today date;
begin
  select * into s from site_settings where id = 1;
  v_today := (now() at time zone s.timezone)::date;

  if p_date < v_today or p_date > v_today + s.max_advance_days then
    return;
  end if;

  return query
  select st.id, g.slot
    from staff st
    join business_hours bh
      on bh.staff_id = st.id
     and bh.weekday  = extract(isodow from p_date)::int
    cross join lateral generate_series(
        (p_date + bh.open_time) at time zone s.timezone,
        (p_date + bh.close_time) at time zone s.timezone
            - make_interval(mins => p_block_minutes),
        make_interval(mins => s.slot_interval_minutes)
    ) as g(slot)
   where st.is_active
     and (p_staff_id is null or st.id = p_staff_id)
     -- staff must be able to do every chosen service
     and (p_service_ids is null or not exists (
            select 1 from unnest(p_service_ids) as u(sid)
             where not exists (
                select 1 from staff_services ss
                 where ss.staff_id = st.id and ss.service_id = u.sid)))
     -- minimum notice
     and g.slot >= now() + make_interval(mins => s.min_notice_minutes)
     -- not during time off
     and not exists (
            select 1 from time_off t
             where (t.staff_id is null or t.staff_id = st.id)
               and tstzrange(t.start_at, t.end_at)
                   && tstzrange(g.slot, g.slot + make_interval(mins => p_block_minutes)))
     -- not clashing with another booking (including its 10 min gap and ours)
     and not exists (
            select 1 from bookings b
             where b.staff_id = st.id
               and (b.status = 'confirmed'
                    or (b.status = 'held' and b.hold_expires_at > now()))
               and tstzrange(b.start_at, b.blocked_until)
                   && tstzrange(g.slot,
                        g.slot + make_interval(mins => p_block_minutes + s.buffer_minutes)))
   order by g.slot, st.id;
end;
$$;

-- Step 1 of booking: reserve the slot for hold_minutes.
-- Raises 'slot_unavailable' if someone else got it first.
create or replace function create_booking_hold(
  p_start_at   timestamptz,
  p_items      jsonb,
  p_staff_id   uuid default null,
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
  v_staff   uuid;
  v_booking bookings;
begin
  select * into s from site_settings where id = 1;
  perform expire_stale_holds();

  select q.block_minutes, q.total_cents, q.service_ids
    into v_block, v_total, v_ids
    from quote_booking(p_items) q;

  -- the requested start time must be one of the genuinely free slots
  select a.staff_id into v_staff
    from get_available_slots(
           (p_start_at at time zone s.timezone)::date, v_block, p_staff_id, v_ids) a
   where a.slot_start = p_start_at
   order by a.staff_id
   limit 1;

  if v_staff is null then
    raise exception 'slot_unavailable';
  end if;

  begin
    insert into bookings (profile_id, staff_id, start_at, end_at, blocked_until,
                          status, hold_expires_at, total_cents)
    values (p_profile_id, v_staff, p_start_at,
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

-- Step 2 of booking: customer details submitted, hold becomes a real booking.
-- (When online payment is added later, the payment webhook calls this instead.)
create or replace function confirm_booking(
  p_booking_id     uuid,
  p_manage_token   uuid,
  p_name           text,
  p_email          text,
  p_mobile         text,
  p_notes          text    default null,
  p_allergy_notes  text    default null,
  p_safety_consent boolean default false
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
         notes = p_notes,
         allergy_notes = p_allergy_notes,
         safety_consent = p_safety_consent,
         updated_at = now()
   where id = b.id
   returning * into b;

  return b;
end;
$$;

-- Cancel. A held (unconfirmed) booking can always be released.
-- A confirmed booking can only be cancelled before the cutoff.
create or replace function cancel_booking(
  p_booking_id   uuid,
  p_manage_token uuid,
  p_reason       text default null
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
   where id = p_booking_id and manage_token = p_manage_token
   for update;
  if not found then raise exception 'booking_not_found'; end if;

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

-- Only the server (service_role) may call these. Browsers cannot.
revoke all on function expire_stale_holds()                       from public, anon, authenticated;
revoke all on function quote_booking(jsonb)                       from public, anon, authenticated;
revoke all on function get_available_slots(date, int, uuid, uuid[]) from public, anon, authenticated;
revoke all on function create_booking_hold(timestamptz, jsonb, uuid, uuid) from public, anon, authenticated;
revoke all on function confirm_booking(uuid, uuid, text, text, text, text, text, boolean) from public, anon, authenticated;
revoke all on function cancel_booking(uuid, uuid, text)           from public, anon, authenticated;

grant execute on function expire_stale_holds()                       to service_role;
grant execute on function quote_booking(jsonb)                       to service_role;
grant execute on function get_available_slots(date, int, uuid, uuid[]) to service_role;
grant execute on function create_booking_hold(timestamptz, jsonb, uuid, uuid) to service_role;
grant execute on function confirm_booking(uuid, uuid, text, text, text, text, text, boolean) to service_role;
grant execute on function cancel_booking(uuid, uuid, text)           to service_role;

-- ---------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY
-- Tables with RLS on and no policy = nobody (except the server) can touch them.
-- ---------------------------------------------------------------------
alter table site_settings     enable row level security;
alter table service_categories enable row level security;
alter table services          enable row level security;
alter table service_options   enable row level security;
alter table staff             enable row level security;
alter table staff_services    enable row level security;
alter table business_hours    enable row level security;
alter table time_off          enable row level security;
alter table profiles          enable row level security;
alter table bookings          enable row level security;
alter table booking_items     enable row level security;

create policy "public can read settings"   on site_settings      for select using (true);
create policy "public can read categories" on service_categories for select using (true);
create policy "public can read services"   on services           for select using (is_active);
create policy "public can read options"    on service_options    for select using (true);
create policy "public can read staff"      on staff              for select using (is_active);

create policy "own profile read"   on profiles for select using (auth.uid() = id);
create policy "own profile update" on profiles for update using (auth.uid() = id);

create policy "own bookings read" on bookings
  for select using (auth.uid() = profile_id);
create policy "own booking items read" on booking_items
  for select using (exists (
    select 1 from bookings b where b.id = booking_items.booking_id and b.profile_id = auth.uid()));

-- ---------------------------------------------------------------------
-- 8. SEED DATA (services from the client; hours/staff are PLACEHOLDERS)
-- ---------------------------------------------------------------------
insert into service_categories (name, sort_order) values
  ('Brows', 1), ('Lashes', 2), ('Face hair removal', 3), ('Facials', 4), ('Body waxing', 5);

insert into services (category_id, slug, name, duration_min, duration_max, block_minutes, sort_order)
select c.id, v.slug, v.name, v.dmin, v.dmax, v.block, v.ord
  from (values
    ('Brows',             'eyebrow-wax-or-threading',        'Eyebrow Wax or Threading',                 10, 15, 15, 1),
    ('Brows',             'eyebrow-tint',                    'Eyebrow Tint',                             12, 15, 15, 2),
    ('Brows',             'eyebrow-henna',                   'Eyebrow Henna',                            15, 20, 20, 3),
    ('Brows',             'eyebrow-lamination',              'Eyebrow Lamination',                       45, 45, 45, 4),
    ('Lashes',            'lash-lift-with-tint',             'Lash Lift with Tint',                      45, 55, 55, 1),
    ('Lashes',            'eyelash-tint',                    'Eyelash Tint',                             12, 15, 15, 2),
    ('Lashes',            'lash-extensions-natural-classic', 'Lash Extensions, Natural or Classic',      60, 60, 60, 3),
    ('Lashes',            'lash-extensions-hybrid-volume',   'Lash Extensions, Hybrid or Volume',        90, 90, 90, 4),
    ('Face hair removal', 'upper-lip',                       'Upper Lip',                                 5,  5,  5, 1),
    ('Face hair removal', 'chin',                            'Chin',                                      5,  5,  5, 2),
    ('Face hair removal', 'full-face',                       'Full Face',                                25, 30, 30, 3),
    ('Facials',           'mini-facial',                     'Mini Facial',                              15, 15, 15, 1),
    ('Facials',           'fruit-hydration-glow-facial',     'Fruit, Hydration and Glow Facial',         30, 30, 30, 2),
    ('Facials',           'deep-cleanse-deluxe-facial',      'Deep Cleanse / Deluxe Facial',             45, 45, 45, 3),
    ('Body waxing',       'underarms',                       'Underarms',                                10, 10, 10, 1),
    ('Body waxing',       'half-arms',                       'Half Arms',                                15, 15, 15, 2),
    ('Body waxing',       'full-arms',                       'Full Arms',                                25, 30, 30, 3),
    ('Body waxing',       'half-legs',                       'Half Legs',                                25, 25, 25, 4)
  ) as v(cat, slug, name, dmin, dmax, block, ord)
  join service_categories c on c.name = v.cat;

-- Services that need the allergy / patch-test questions at booking time
update services set requires_safety_check = true
 where slug in ('eyebrow-tint', 'eyebrow-henna', 'eyebrow-lamination', 'lash-lift-with-tint',
                'eyelash-tint', 'lash-extensions-natural-classic', 'lash-extensions-hybrid-volume');

insert into service_options (service_id, label, sort_order)
select sv.id, o.label, o.ord
  from (values
    ('eyebrow-wax-or-threading',        'Wax',     1),
    ('eyebrow-wax-or-threading',        'Thread',  2),
    ('upper-lip',                       'Wax',     1),
    ('upper-lip',                       'Thread',  2),
    ('chin',                            'Wax',     1),
    ('chin',                            'Thread',  2),
    ('full-face',                       'Wax',     1),
    ('full-face',                       'Thread',  2),
    ('lash-extensions-natural-classic', 'Natural', 1),
    ('lash-extensions-natural-classic', 'Classic', 2),
    ('lash-extensions-hybrid-volume',   'Hybrid',  1),
    ('lash-extensions-hybrid-volume',   'Volume',  2)
  ) as o(slug, label, ord)
  join services sv on sv.slug = o.slug;

-- PLACEHOLDER staff and hours: one therapist, Monday-Saturday 10:00-18:00, Sunday closed.
-- Replace with the real details once the client confirms.
insert into staff (name) values ('Therapist 1');

insert into staff_services (staff_id, service_id)
select st.id, sv.id from staff st cross join services sv where st.name = 'Therapist 1';

insert into business_hours (staff_id, weekday, open_time, close_time)
select st.id, d, time '10:00', time '18:00'
  from staff st cross join generate_series(1, 6) as d
 where st.name = 'Therapist 1';

-- Optional cleanup every 5 minutes (enable pg_cron in Supabase > Database > Extensions first):
-- select cron.schedule('expire-holds', '*/5 * * * *', $$select expire_stale_holds()$$);
