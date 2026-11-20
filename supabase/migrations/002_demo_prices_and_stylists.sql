-- =====================================================================
-- TEA N BEAUTY - Migration 002
-- 1) DEMO prices (AUD, GST-inclusive style, rough Melbourne market). Replace with real prices later.
-- 2) Five stylists (placeholders) instead of one.
-- 3) "Any available stylist" assignment that spreads bookings fairly.
-- 4) Helper to list which stylists can do the chosen services.
-- Run in Supabase SQL Editor AFTER booking_schema.sql. Safe to run once.
-- Save in the project as supabase/migrations/002_demo_prices_and_stylists.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. DEMO PRICES (price_cents = AUD cents). All of these are placeholders.
-- ---------------------------------------------------------------------
update services s
   set price_cents = v.cents
  from (values
    ('eyebrow-wax-or-threading',        2000),
    ('eyebrow-tint',                    2000),
    ('eyebrow-henna',                   5000),
    ('eyebrow-lamination',              8500),
    ('lash-lift-with-tint',             9500),
    ('eyelash-tint',                    2500),
    ('lash-extensions-natural-classic', 15000),
    ('lash-extensions-hybrid-volume',   19000),
    ('upper-lip',                       1200),
    ('chin',                            1200),
    ('full-face',                       5500),
    ('mini-facial',                     4000),
    ('fruit-hydration-glow-facial',     6500),
    ('deep-cleanse-deluxe-facial',      9500),
    ('underarms',                       2000),
    ('half-arms',                       3000),
    ('full-arms',                       4500),
    ('half-legs',                       4500)
  ) as v(slug, cents)
 where s.slug = v.slug;

-- ---------------------------------------------------------------------
-- 2. FIVE STYLISTS (placeholder names, replace with real ones later)
-- ---------------------------------------------------------------------
alter table staff add column if not exists sort_order int not null default 0;

update staff set name = 'Stylist 1', sort_order = 1 where name = 'Therapist 1';

insert into staff (name, sort_order)
select v.name, v.ord
  from (values ('Stylist 2', 2), ('Stylist 3', 3), ('Stylist 4', 4), ('Stylist 5', 5)) as v(name, ord)
 where not exists (select 1 from staff st where st.name = v.name);

-- Every stylist can do every service for now (restrict later in staff_services)
insert into staff_services (staff_id, service_id)
select st.id, sv.id
  from staff st cross join services sv
on conflict do nothing;

-- Same placeholder hours for everyone: Monday-Saturday 10:00-18:00, Sunday closed
insert into business_hours (staff_id, weekday, open_time, close_time)
select st.id, d, time '10:00', time '18:00'
  from staff st cross join generate_series(1, 6) as d
on conflict (staff_id, weekday) do nothing;

-- ---------------------------------------------------------------------
-- 3. FAIR "ANY STYLIST" ASSIGNMENT
-- Same signature as before, so existing permissions stay.
-- When no stylist is chosen (p_staff_id is null), the free stylist with the
-- fewest bookings that day gets it (ties go to the lower sort_order).
-- ---------------------------------------------------------------------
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
  v_day     date;
begin
  select * into s from site_settings where id = 1;
  perform expire_stale_holds();

  select q.block_minutes, q.total_cents, q.service_ids
    into v_block, v_total, v_ids
    from quote_booking(p_items) q;

  v_day := (p_start_at at time zone s.timezone)::date;

  select a.staff_id into v_staff
    from get_available_slots(v_day, v_block, p_staff_id, v_ids) a
    join staff st on st.id = a.staff_id
   where a.slot_start = p_start_at
   order by (select count(*)
               from bookings b
              where b.staff_id = a.staff_id
                and b.status in ('held', 'confirmed')
                and (b.start_at at time zone s.timezone)::date = v_day),
            st.sort_order,
            a.staff_id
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
    -- Someone took that stylist a split second earlier. If the customer chose
    -- "any stylist", try the next free stylist before giving up.
    if p_staff_id is null then
      select a.staff_id into v_staff
        from get_available_slots(v_day, v_block, null, v_ids) a
        join staff st on st.id = a.staff_id
       where a.slot_start = p_start_at
       order by st.sort_order, a.staff_id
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
    else
      raise exception 'slot_unavailable';
    end if;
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
-- 4. WHICH STYLISTS CAN DO ALL THE CHOSEN SERVICES (for the stylist picker)
-- ---------------------------------------------------------------------
create or replace function staff_for_services(p_service_ids uuid[])
returns table (id uuid, name text, bio text, photo_url text, sort_order int)
language sql
stable
security definer
set search_path = public
as $$
  select st.id, st.name, st.bio, st.photo_url, st.sort_order
    from staff st
   where st.is_active
     and not exists (
           select 1 from unnest(p_service_ids) as u(sid)
            where not exists (
                  select 1 from staff_services ss
                   where ss.staff_id = st.id and ss.service_id = u.sid))
   order by st.sort_order, st.name;
$$;

revoke all on function staff_for_services(uuid[]) from public, anon, authenticated;
grant execute on function staff_for_services(uuid[]) to service_role;

revoke all on function create_booking_hold(timestamptz, jsonb, uuid, uuid) from public, anon, authenticated;
grant execute on function create_booking_hold(timestamptz, jsonb, uuid, uuid) to service_role;
