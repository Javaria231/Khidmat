-- Booking module migration. Review and apply manually to the intended Supabase
-- project. Reuses public.facilities, departments, and doctors.
create extension if not exists pgcrypto;

create table if not exists public.patient_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.booking_staff_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'staff')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.doctor_schedules (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  appointment_duration_minutes integer not null check (appointment_duration_minutes between 5 and 240),
  average_consultation_minutes integer not null check (average_consultation_minutes between 1 and 240),
  daily_capacity integer not null check (daily_capacity > 0),
  effective_from date not null default current_date,
  effective_until date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (effective_until is null or effective_until >= effective_from)
);
create index if not exists doctor_schedules_doctor_weekday_idx
  on public.doctor_schedules (doctor_id, weekday, effective_from) where active;

create table if not exists public.doctor_schedule_exceptions (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  exception_date date not null,
  is_available boolean not null default false,
  starts_at time,
  ends_at time,
  appointment_duration_minutes integer check (appointment_duration_minutes between 5 and 240),
  average_consultation_minutes integer check (average_consultation_minutes between 1 and 240),
  daily_capacity integer check (daily_capacity > 0),
  reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (doctor_id, exception_date),
  check (not is_available or (starts_at is not null and ends_at > starts_at))
);

create table if not exists public.daily_queues (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors(id) on delete restrict,
  queue_date date not null,
  last_token_number integer not null default 0 check (last_token_number >= 0),
  current_token_number integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (doctor_id, queue_date)
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patient_profiles(id) on delete restrict,
  facility_id uuid not null references public.facilities(id) on delete restrict,
  department_id uuid not null references public.departments(id) on delete restrict,
  doctor_id uuid not null references public.doctors(id) on delete restrict,
  schedule_id uuid references public.doctor_schedules(id) on delete set null,
  queue_id uuid not null references public.daily_queues(id) on delete restrict,
  appointment_date date not null,
  slot_start time not null,
  slot_end time not null,
  status text not null default 'confirmed'
    check (status in ('confirmed', 'waiting', 'serving', 'completed', 'skipped', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz,
  check (slot_end > slot_start),
  unique (id, queue_id)
);
create index if not exists appointments_patient_date_idx on public.appointments (patient_id, appointment_date desc);
create index if not exists appointments_doctor_date_status_idx on public.appointments (doctor_id, appointment_date, status);
create index if not exists appointments_facility_date_idx on public.appointments (facility_id, appointment_date);
create unique index if not exists appointments_active_slot_unique
  on public.appointments (doctor_id, appointment_date, slot_start) where status <> 'cancelled';

create table if not exists public.queue_tokens (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique,
  queue_id uuid not null references public.daily_queues(id) on delete restrict,
  token_number integer not null check (token_number > 0),
  status text not null default 'waiting'
    check (status in ('waiting', 'serving', 'completed', 'skipped', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (appointment_id, queue_id) references public.appointments(id, queue_id) on delete cascade,
  unique (queue_id, token_number)
);
create index if not exists queue_tokens_queue_status_number_idx on public.queue_tokens (queue_id, status, token_number);

create or replace function public.handle_new_patient()
returns trigger language plpgsql security definer set search_path = public
as $$ begin
  insert into public.patient_profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), new.raw_user_meta_data->>'phone');
  return new;
end $$;
drop trigger if exists on_auth_user_created_patient on auth.users;
create trigger on_auth_user_created_patient after insert on auth.users
for each row execute procedure public.handle_new_patient();

create or replace function public.bmkc_today()
returns date language sql stable set search_path = public
as $$ select (now() at time zone 'Asia/Karachi')::date; $$;

create or replace function public.booking_is_staff()
returns boolean language sql stable security definer set search_path = public, auth
as $$ select exists (select 1 from public.booking_staff_roles r
  where r.user_id = auth.uid() and r.active and r.role in ('admin', 'staff')); $$;
create or replace function public.booking_is_admin()
returns boolean language sql stable security definer set search_path = public, auth
as $$ select exists (select 1 from public.booking_staff_roles r
  where r.user_id = auth.uid() and r.active and r.role = 'admin'); $$;

create or replace function public.save_schedule_exception(p_doctor_id uuid, p_date date,
  p_is_available boolean, p_starts_at time, p_ends_at time, p_duration integer,
  p_average integer, p_capacity integer, p_reason text)
returns public.doctor_schedule_exceptions
language plpgsql security definer set search_path = public, auth
as $$
declare v_row public.doctor_schedule_exceptions%rowtype;
begin
  if not public.booking_is_staff() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_is_available and (p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at
    or p_duration is null or p_duration < 5 or p_average is null or p_average < 1
    or p_capacity is null or p_capacity < 1) then
    raise exception 'Valid opening hours, durations, and capacity are required' using errcode = '22023';
  end if;
  insert into public.daily_queues (doctor_id, queue_date) values (p_doctor_id, p_date)
    on conflict (doctor_id, queue_date) do nothing;
  perform 1 from public.daily_queues where doctor_id = p_doctor_id and queue_date = p_date for update;
  insert into public.doctor_schedule_exceptions (doctor_id, exception_date, is_available,
    starts_at, ends_at, appointment_duration_minutes, average_consultation_minutes,
    daily_capacity, reason, created_by)
  values (p_doctor_id, p_date, p_is_available, p_starts_at, p_ends_at, p_duration,
    p_average, p_capacity, p_reason, auth.uid())
  on conflict (doctor_id, exception_date) do update set is_available = excluded.is_available,
    starts_at = excluded.starts_at, ends_at = excluded.ends_at,
    appointment_duration_minutes = excluded.appointment_duration_minutes,
    average_consultation_minutes = excluded.average_consultation_minutes,
    daily_capacity = excluded.daily_capacity, reason = excluded.reason,
    created_by = excluded.created_by
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.create_booking(p_doctor_id uuid, p_date date, p_slot_start time)
returns table (appointment_id uuid, token_number integer, queue_id uuid)
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_patient_id uuid := auth.uid();
  v_department_id uuid;
  v_facility_id uuid;
  v_schedule public.doctor_schedules%rowtype;
  v_exception public.doctor_schedule_exceptions%rowtype;
  v_start time;
  v_end time;
  v_duration integer;
  v_capacity integer;
  v_schedule_id uuid;
  v_queue_id uuid;
  v_token integer;
  v_appointment_id uuid;
  v_count integer;
begin
  if v_patient_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_date < public.bmkc_today() or p_date > public.bmkc_today() + 90 then
    raise exception 'Date is outside the booking window' using errcode = '22023';
  end if;
  select d.department_id, dep.facility_id into v_department_id, v_facility_id
  from public.doctors d join public.departments dep on dep.id = d.department_id where d.id = p_doctor_id;
  if v_department_id is null then raise exception 'Doctor not found' using errcode = '22023'; end if;

  insert into public.daily_queues (doctor_id, queue_date) values (p_doctor_id, p_date)
  on conflict (doctor_id, queue_date) do nothing;
  select q.id into v_queue_id from public.daily_queues q
  where q.doctor_id = p_doctor_id and q.queue_date = p_date for update;

  select * into v_exception from public.doctor_schedule_exceptions e
  where e.doctor_id = p_doctor_id and e.exception_date = p_date for share;
  if found then
    if not v_exception.is_available then raise exception 'Doctor is unavailable on this date' using errcode = '22023'; end if;
    v_start := v_exception.starts_at; v_end := v_exception.ends_at;
    v_duration := v_exception.appointment_duration_minutes; v_capacity := v_exception.daily_capacity;
  else
    select * into v_schedule from public.doctor_schedules s
    where s.doctor_id = p_doctor_id and s.weekday = extract(dow from p_date)::smallint
      and s.active and s.effective_from <= p_date
      and (s.effective_until is null or s.effective_until >= p_date)
    order by s.effective_from desc limit 1 for share;
    if not found then raise exception 'No active schedule for this date' using errcode = '22023'; end if;
    v_start := v_schedule.starts_at; v_end := v_schedule.ends_at;
    v_duration := v_schedule.appointment_duration_minutes; v_capacity := v_schedule.daily_capacity;
    v_schedule_id := v_schedule.id;
  end if;
  if v_duration is null or v_capacity is null or p_slot_start < v_start
    or p_slot_start + make_interval(mins => v_duration) > v_end
    or mod(extract(epoch from (p_slot_start - v_start))::integer, v_duration * 60) <> 0 then
    raise exception 'Slot is outside configured availability' using errcode = '22023';
  end if;

  select count(*) into v_count from public.appointments a
  where a.doctor_id = p_doctor_id and a.appointment_date = p_date and a.status <> 'cancelled';
  if v_count >= v_capacity then raise exception 'Daily capacity has been reached' using errcode = '22023'; end if;
  if exists (select 1 from public.appointments a where a.patient_id = v_patient_id
    and a.doctor_id = p_doctor_id and a.appointment_date = p_date and a.status <> 'cancelled') then
    raise exception 'You already have an appointment with this doctor on this date' using errcode = '23505';
  end if;
  update public.daily_queues q set last_token_number = q.last_token_number + 1, updated_at = now()
  where q.id = v_queue_id returning q.last_token_number into v_token;
  insert into public.appointments (patient_id, facility_id, department_id, doctor_id, schedule_id,
    queue_id, appointment_date, slot_start, slot_end)
  values (v_patient_id, v_facility_id, v_department_id, p_doctor_id, v_schedule_id,
    v_queue_id, p_date, p_slot_start, p_slot_start + make_interval(mins => v_duration))
  returning id into v_appointment_id;
  insert into public.queue_tokens (appointment_id, queue_id, token_number)
  values (v_appointment_id, v_queue_id, v_token);
  return query select v_appointment_id, v_token, v_queue_id;
end $$;

create or replace function public.cancel_booking(p_appointment_id uuid)
returns void language plpgsql security definer set search_path = public, auth
as $$
declare v_appointment public.appointments%rowtype; v_queue_id uuid;
begin
  select queue_id into v_queue_id from public.appointments where id = p_appointment_id;
  if not found then raise exception 'Appointment not found' using errcode = 'P0002'; end if;
  perform 1 from public.daily_queues where id = v_queue_id for update;
  select * into v_appointment from public.appointments where id = p_appointment_id for update;
  if not found then raise exception 'Appointment not found' using errcode = 'P0002'; end if;
  if v_appointment.patient_id <> auth.uid() and not public.booking_is_staff() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if v_appointment.status not in ('confirmed', 'waiting')
    or v_appointment.appointment_date < public.bmkc_today()
    or (v_appointment.appointment_date = public.bmkc_today()
      and v_appointment.slot_start <= (now() at time zone 'Asia/Karachi')::time) then
    raise exception 'Appointment is no longer eligible for cancellation' using errcode = '22023';
  end if;
  update public.appointments set status = 'cancelled', cancelled_at = now(), updated_at = now() where id = p_appointment_id;
  update public.queue_tokens set status = 'cancelled', updated_at = now() where appointment_id = p_appointment_id;
  update public.daily_queues set updated_at = now() where id = v_queue_id;
end $$;

create or replace function public.call_next_token(p_queue_id uuid)
returns table (appointment_id uuid, token_number integer)
language plpgsql security definer set search_path = public, auth
as $$
declare v_token public.queue_tokens%rowtype; v_queue_id uuid;
begin
  if not public.booking_is_staff() then raise exception 'Not authorized' using errcode = '42501'; end if;
  perform 1 from public.daily_queues where id = p_queue_id for update;
  if not found then raise exception 'Queue not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.queue_tokens where queue_id = p_queue_id and status = 'serving') then
    raise exception 'Complete or skip the current patient first' using errcode = '22023';
  end if;
  select * into v_token from public.queue_tokens where queue_id = p_queue_id and status = 'waiting'
  order by token_number for update limit 1;
  if not found then raise exception 'No waiting patients' using errcode = 'P0002'; end if;
  update public.queue_tokens set status = 'serving', updated_at = now() where id = v_token.id;
  update public.appointments set status = 'serving', updated_at = now() where id = v_token.appointment_id;
  update public.daily_queues set current_token_number = v_token.token_number, updated_at = now() where id = p_queue_id;
  return query select v_token.appointment_id, v_token.token_number;
end $$;

create or replace function public.update_queue_token(p_appointment_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public, auth
as $$
declare v_token public.queue_tokens%rowtype;
begin
  if not public.booking_is_staff() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_status not in ('completed', 'skipped', 'cancelled') then raise exception 'Invalid queue transition' using errcode = '22023'; end if;
  select queue_id into v_queue_id from public.queue_tokens where appointment_id = p_appointment_id;
  if not found then raise exception 'Token not found' using errcode = 'P0002'; end if;
  perform 1 from public.daily_queues where id = v_queue_id for update;
  select * into v_token from public.queue_tokens where appointment_id = p_appointment_id for update;
  if not found or v_token.status <> 'serving' then
    raise exception 'Only the serving token can be completed or skipped' using errcode = '22023';
  end if;
  update public.queue_tokens set status = p_status, updated_at = now() where id = v_token.id;
  update public.appointments set status = p_status, updated_at = now() where id = p_appointment_id;
  update public.daily_queues set current_token_number = null, updated_at = now() where id = v_token.queue_id;
end $$;

create or replace function public.get_available_slots(p_doctor_id uuid, p_date date)
returns table (slot_start time)
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_schedule public.doctor_schedules%rowtype;
  v_exception public.doctor_schedule_exceptions%rowtype;
  v_start time;
  v_end time;
  v_duration integer;
  v_capacity integer;
  v_booked integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_date < public.bmkc_today() or p_date > public.bmkc_today() + 90 then return; end if;
  select * into v_exception from public.doctor_schedule_exceptions e
    where e.doctor_id = p_doctor_id and e.exception_date = p_date for share;
  if found then
    if not v_exception.is_available then return; end if;
    v_start := v_exception.starts_at; v_end := v_exception.ends_at;
    v_duration := v_exception.appointment_duration_minutes; v_capacity := v_exception.daily_capacity;
  else
    select * into v_schedule from public.doctor_schedules s
      where s.doctor_id = p_doctor_id and s.weekday = extract(dow from p_date)::smallint
        and s.active and s.effective_from <= p_date
        and (s.effective_until is null or s.effective_until >= p_date)
      order by s.effective_from desc limit 1 for share;
    if not found then return; end if;
    v_start := v_schedule.starts_at; v_end := v_schedule.ends_at;
    v_duration := v_schedule.appointment_duration_minutes; v_capacity := v_schedule.daily_capacity;
  end if;
  if v_duration is null or v_capacity is null then return; end if;
  select count(*) into v_booked from public.appointments a
    where a.doctor_id = p_doctor_id and a.appointment_date = p_date and a.status <> 'cancelled';
  if v_booked >= v_capacity then return; end if;
  return query
    select candidate::time
    from generate_series(p_date + v_start, p_date + v_end - make_interval(mins => v_duration),
      make_interval(mins => v_duration)) candidate
    where not exists (select 1 from public.appointments a
      where a.doctor_id = p_doctor_id and a.appointment_date = p_date
        and a.slot_start = candidate::time and a.status <> 'cancelled')
    order by candidate;
end $$;

create or replace function public.get_queue_status(p_appointment_id uuid)
returns table (queue_id uuid, token_number integer, current_token_number integer, patients_ahead integer,
  appointment_status text, average_consultation_minutes integer, appointment_date date,
  appointment_time time, doctor_name text, facility_name text)
language plpgsql security definer set search_path = public, auth
as $$
declare v_appointment public.appointments%rowtype;
begin
  select * into v_appointment from public.appointments where id = p_appointment_id;
  if not found then raise exception 'Appointment not found' using errcode = 'P0002'; end if;
  if v_appointment.patient_id <> auth.uid() and not public.booking_is_staff() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
    select t.queue_id, t.token_number, q.current_token_number,
      (select count(*)::integer from public.queue_tokens ahead
        where ahead.queue_id = t.queue_id and ahead.token_number < t.token_number
          and ahead.status in ('waiting', 'serving')),
      v_appointment.status,
      coalesce(e.average_consultation_minutes, s.average_consultation_minutes),
      v_appointment.appointment_date, v_appointment.slot_start, d.name, f.name
    from public.queue_tokens t join public.daily_queues q on q.id = t.queue_id
    join public.doctors d on d.id = v_appointment.doctor_id
    join public.departments dep on dep.id = v_appointment.department_id
    join public.facilities f on f.id = dep.facility_id
    left join public.doctor_schedule_exceptions e on e.doctor_id = v_appointment.doctor_id
      and e.exception_date = v_appointment.appointment_date
    left join public.doctor_schedules s on s.id = v_appointment.schedule_id
    where t.appointment_id = p_appointment_id;
end $$;

create or replace function public.protect_booked_schedule_changes()
returns trigger language plpgsql set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.doctor_id::text || ':' || new.weekday::text, 0));
  if new.active and exists (select 1 from public.doctor_schedules s where s.doctor_id = new.doctor_id
    and s.weekday = new.weekday and s.active and (tg_op = 'INSERT' or s.id <> new.id)
    and s.effective_from <= coalesce(new.effective_until, 'infinity'::date)
    and coalesce(s.effective_until, 'infinity'::date) >= new.effective_from) then
    raise exception 'Schedule dates overlap another active schedule for this weekday' using errcode = '23P01';
  end if;
  if tg_op = 'UPDATE' then
    if exists (select 1 from public.appointments a where a.schedule_id = old.id
      and a.status in ('confirmed', 'waiting', 'serving') and a.appointment_date >= public.bmkc_today()
      and (a.appointment_date < new.effective_from
        or (new.effective_until is not null and a.appointment_date > new.effective_until)
        or a.slot_start < new.starts_at or a.slot_end > new.ends_at
        or a.slot_end <> a.slot_start + make_interval(mins => new.appointment_duration_minutes)
        or mod(extract(epoch from (a.slot_start - new.starts_at))::integer, new.appointment_duration_minutes * 60) <> 0
        or extract(dow from a.appointment_date)::smallint <> new.weekday)) then
      raise exception 'Schedule conflicts with existing appointments; resolve them explicitly first' using errcode = '23514';
    end if;
    if exists (select 1 from public.appointments a where a.schedule_id = old.id
      and a.status in ('confirmed', 'waiting', 'serving') and a.appointment_date >= public.bmkc_today()
      group by a.appointment_date having count(*) > new.daily_capacity) then
      raise exception 'Daily capacity is below the number of existing appointments' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists protect_booked_schedule_changes on public.doctor_schedules;
create trigger protect_booked_schedule_changes before insert or update on public.doctor_schedules
for each row execute procedure public.protect_booked_schedule_changes();

create or replace function public.protect_booked_exception_changes()
returns trigger language plpgsql set search_path = public
as $$
begin
  if exists (select 1 from public.appointments a where a.doctor_id = new.doctor_id
    and a.appointment_date = new.exception_date and a.status in ('confirmed', 'waiting', 'serving')
    and (not new.is_available or a.slot_start < new.starts_at or a.slot_end > new.ends_at
      or a.slot_end <> a.slot_start + make_interval(mins => new.appointment_duration_minutes)
      or mod(extract(epoch from (a.slot_start - new.starts_at))::integer, new.appointment_duration_minutes * 60) <> 0)) then
    raise exception 'Schedule exception conflicts with existing appointments; resolve them explicitly first' using errcode = '23514';
  end if;
  if new.daily_capacity is not null and exists (
    select 1 from public.appointments a where a.doctor_id = new.doctor_id
      and a.appointment_date = new.exception_date and a.status in ('confirmed', 'waiting', 'serving')
      group by a.appointment_date having count(*) > new.daily_capacity
  ) then
    raise exception 'Daily capacity is below the number of existing appointments' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists protect_booked_exception_changes on public.doctor_schedule_exceptions;
create trigger protect_booked_exception_changes before insert or update on public.doctor_schedule_exceptions
for each row execute procedure public.protect_booked_exception_changes();

create or replace function public.delete_schedule_exception(p_exception_id uuid)
returns void language plpgsql security definer set search_path = public, auth
as $$
declare v_exception public.doctor_schedule_exceptions%rowtype;
begin
  if not public.booking_is_staff() then raise exception 'Not authorized' using errcode = '42501'; end if;
  select * into v_exception from public.doctor_schedule_exceptions where id = p_exception_id;
  if not found then raise exception 'Date exception not found' using errcode = 'P0002'; end if;
  perform 1 from public.daily_queues where doctor_id = v_exception.doctor_id and queue_date = v_exception.exception_date for update;
  if exists (select 1 from public.appointments a join public.doctor_schedules s
      on s.doctor_id = a.doctor_id and s.weekday = extract(dow from a.appointment_date)::smallint
        and s.active and s.effective_from <= a.appointment_date
        and (s.effective_until is null or s.effective_until >= a.appointment_date)
    where a.doctor_id = v_exception.doctor_id and a.appointment_date = v_exception.exception_date
      and a.status in ('confirmed', 'waiting', 'serving') and a.appointment_date >= public.bmkc_today()
      and (a.slot_start < s.starts_at or a.slot_end > s.ends_at
        or a.slot_end <> a.slot_start + make_interval(mins => s.appointment_duration_minutes)
        or mod(extract(epoch from (a.slot_start - s.starts_at))::integer, s.appointment_duration_minutes * 60) <> 0))
    or (not exists (select 1 from public.doctor_schedules s where s.doctor_id = v_exception.doctor_id
      and s.weekday = extract(dow from v_exception.exception_date)::smallint and s.active
      and s.effective_from <= v_exception.exception_date
      and (s.effective_until is null or s.effective_until >= v_exception.exception_date))
      and exists (select 1 from public.appointments a where a.doctor_id = v_exception.doctor_id
        and a.appointment_date = v_exception.exception_date
        and a.status in ('confirmed', 'waiting', 'serving') and a.appointment_date >= public.bmkc_today())) then
    raise exception 'Removing this exception conflicts with booked appointments' using errcode = '23514';
  end if;
  if exists (select 1 from public.appointments a join public.doctor_schedules s
      on s.doctor_id = a.doctor_id and s.weekday = extract(dow from a.appointment_date)::smallint
        and s.active and s.effective_from <= a.appointment_date
        and (s.effective_until is null or s.effective_until >= a.appointment_date)
    where a.doctor_id = v_exception.doctor_id and a.appointment_date = v_exception.exception_date
      and a.status in ('confirmed', 'waiting', 'serving') and a.appointment_date >= public.bmkc_today()
    group by s.daily_capacity having count(*) > s.daily_capacity) then
    raise exception 'Removing this exception exceeds the weekly schedule capacity' using errcode = '23514';
  end if;
  delete from public.doctor_schedule_exceptions where id = p_exception_id;
end $$;

alter table public.patient_profiles enable row level security;
alter table public.booking_staff_roles enable row level security;
alter table public.doctor_schedules enable row level security;
alter table public.doctor_schedule_exceptions enable row level security;
alter table public.daily_queues enable row level security;
alter table public.appointments enable row level security;
alter table public.queue_tokens enable row level security;

drop policy if exists patient_profile_read_self on public.patient_profiles;
create policy patient_profile_read_self on public.patient_profiles for select to authenticated using (id = auth.uid());
drop policy if exists patient_profile_update_self on public.patient_profiles;
create policy patient_profile_update_self on public.patient_profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists patient_profile_staff_read on public.patient_profiles;
create policy patient_profile_staff_read on public.patient_profiles for select to authenticated using (public.booking_is_staff());
drop policy if exists booking_staff_role_read_self on public.booking_staff_roles;
create policy booking_staff_role_read_self on public.booking_staff_roles for select to authenticated using (user_id = auth.uid());
drop policy if exists doctor_schedules_read_authenticated on public.doctor_schedules;
create policy doctor_schedules_read_authenticated on public.doctor_schedules for select to authenticated using (active);
drop policy if exists doctor_schedules_staff_all on public.doctor_schedules;
create policy doctor_schedules_staff_all on public.doctor_schedules for all to authenticated using (public.booking_is_staff()) with check (public.booking_is_staff());
drop policy if exists schedule_exceptions_read_authenticated on public.doctor_schedule_exceptions;
create policy schedule_exceptions_read_authenticated on public.doctor_schedule_exceptions for select to authenticated using (true);
drop policy if exists daily_queues_staff_read on public.daily_queues;
create policy daily_queues_staff_read on public.daily_queues for select to authenticated using (public.booking_is_staff());
drop policy if exists daily_queues_patient_read on public.daily_queues;
create policy daily_queues_patient_read on public.daily_queues for select to authenticated using (
  exists (select 1 from public.appointments a where a.queue_id = daily_queues.id and a.patient_id = auth.uid())
);
drop policy if exists appointments_owner_or_staff_read on public.appointments;
create policy appointments_owner_or_staff_read on public.appointments for select to authenticated using (patient_id = auth.uid() or public.booking_is_staff());
drop policy if exists queue_tokens_owner_or_staff_read on public.queue_tokens;
create policy queue_tokens_owner_or_staff_read on public.queue_tokens for select to authenticated using (
  public.booking_is_staff() or exists (select 1 from public.appointments a where a.id = appointment_id and a.patient_id = auth.uid())
);

grant select, update on public.patient_profiles to authenticated;
grant select on public.booking_staff_roles, public.doctor_schedule_exceptions,
  public.daily_queues, public.appointments, public.queue_tokens to authenticated;
grant select, insert, update, delete on public.doctor_schedules to authenticated;
revoke all on function public.create_booking(uuid, date, time) from public, anon;
revoke all on function public.cancel_booking(uuid) from public, anon;
revoke all on function public.call_next_token(uuid) from public, anon;
revoke all on function public.update_queue_token(uuid, text) from public, anon;

grant execute on function public.booking_is_staff() to authenticated;
grant execute on function public.booking_is_admin() to authenticated;
grant execute on function public.create_booking(uuid, date, time) to authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;
grant execute on function public.call_next_token(uuid) to authenticated;
grant execute on function public.update_queue_token(uuid, text) to authenticated;
grant execute on function public.get_available_slots(uuid, date) to authenticated;
grant execute on function public.get_queue_status(uuid) to authenticated;
grant execute on function public.save_schedule_exception(uuid, date, boolean, time, time, integer, integer, integer, text) to authenticated;
grant execute on function public.delete_schedule_exception(uuid) to authenticated;
revoke all on function public.get_available_slots(uuid, date) from public, anon;
revoke all on function public.get_queue_status(uuid) from public, anon;
revoke all on function public.save_schedule_exception(uuid, date, boolean, time, time, integer, integer, integer, text) from public, anon;
revoke all on function public.delete_schedule_exception(uuid) from public, anon;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'daily_queues') then
      alter publication supabase_realtime add table public.daily_queues;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'queue_tokens') then
      alter publication supabase_realtime add table public.queue_tokens;
    end if;
  end if;
exception when duplicate_object then null;
end $$;
