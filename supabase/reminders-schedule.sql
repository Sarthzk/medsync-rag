-- Run ONCE in the Supabase SQL editor after the app is deployed with CRON_SECRET set.
-- Every 5 minutes Supabase calls the app, which sends any reminders that just came due.
--
-- 1. Replace <APP_URL> (for example https://medsync-iota.vercel.app) and <CRON_SECRET> below.
--    The secret goes into Supabase Vault, not into the job text.
-- 2. This is not a migration because it holds a secret and a URL that differ per environment.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select vault.create_secret('<CRON_SECRET>', 'reminders_cron_secret');

select cron.schedule(
  'medsync-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url     := '<APP_URL>/api/cron/reminders',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret'),
      'Content-Type', 'application/json'
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- To stop:  select cron.unschedule('medsync-reminders');
