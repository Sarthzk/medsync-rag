-- Real medication reminders: daily times per medicine, web-push subscriptions, and a delivery log
-- that makes "send each reminder once" safe even if the scheduler fires twice.

-- Local clock times ("08:00", "20:30") in the user's own time zone (profiles.timezone).
alter table public.medication_reminders
  add column times text[] not null default '{}'
    check (
      cardinality(times) <= 6
      and (array_to_string(times, ',') ~ '^$|^([01][0-9]|2[0-3]):[0-5][0-9](,([01][0-9]|2[0-3]):[0-5][0-9])*$')
    );

-- Email is the fallback when a user has no working push subscription; each email links to an opt-out.
alter table public.user_settings
  add column email_reminders boolean not null default true;

create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  endpoint   text not null unique check (char_length(endpoint) <= 2000),
  p256dh     text not null check (char_length(p256dh) <= 200),
  auth       text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- One row per reminder slot. The primary key is the guard: a second claim of the same slot inserts nothing.
create table public.reminder_deliveries (
  reminder_id   uuid not null references public.medication_reminders (id) on delete cascade,
  scheduled_for timestamptz not null,
  channel       text not null default 'pending' check (channel in ('pending', 'push', 'email', 'none')),
  created_at    timestamptz not null default now(),
  primary key (reminder_id, scheduled_for)
);
create index reminder_deliveries_created_idx on public.reminder_deliveries (created_at);

alter table public.push_subscriptions  enable row level security;
alter table public.reminder_deliveries enable row level security;

create policy "push_subscriptions: owner read" on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "push_subscriptions: owner insert" on public.push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "push_subscriptions: owner delete" on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);
-- reminder_deliveries has no policies: only the service role (the cron route) reads or writes it.

revoke all on public.push_subscriptions, public.reminder_deliveries from anon;
grant select, insert, delete on public.push_subscriptions to authenticated;

/**
 * Claims the reminder slots that came due in the last p_window and returns them. A slot is "due"
 * when its local time in the user's time zone, on the user's local date, falls in (now - window, now].
 * Both the date of p_now and of p_now - window are tried, so a slot just before local midnight is
 * not lost. Called only by the cron route with the service role.
 */
create or replace function public.claim_due_reminders(p_now timestamptz default now(), p_window interval default interval '10 minutes')
returns table (
  reminder_id     uuid,
  user_id         uuid,
  medication_name text,
  scheduled_for   timestamptz,
  email_reminders boolean
)
language sql
security definer
set search_path = ''
as $$
  with candidates as (
    select r.id as reminder_id, r.user_id, r.medication_name, s.email_reminders,
           ((d.day + t.slot::time) at time zone p.timezone) as scheduled_for
    from public.medication_reminders r
    join public.user_settings s on s.user_id = r.user_id and s.notifications_enabled
    join public.profiles p on p.user_id = r.user_id
    cross join lateral unnest(r.times) as t(slot)
    cross join lateral (
      select distinct ((p_now at time zone p.timezone)::date) as day
      union
      select ((p_now - p_window) at time zone p.timezone)::date
    ) d
    where r.reminder_enabled
  ),
  claimed as (
    insert into public.reminder_deliveries (reminder_id, scheduled_for)
    select c.reminder_id, c.scheduled_for
    from candidates c
    where c.scheduled_for <= p_now and c.scheduled_for > p_now - p_window
    on conflict do nothing
    returning reminder_id, scheduled_for
  )
  select c.reminder_id, c.user_id, c.medication_name, cl.scheduled_for, c.email_reminders
  from claimed cl
  join candidates c on c.reminder_id = cl.reminder_id and c.scheduled_for = cl.scheduled_for;
$$;
revoke execute on function public.claim_due_reminders(timestamptz, interval) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(timestamptz, interval) to service_role;
