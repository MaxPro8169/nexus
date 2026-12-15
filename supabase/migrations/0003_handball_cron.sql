-- Handball-Daten (nuLiga) automatisch neu laden: morgens und abends (Zeiten in UTC, also ca. 6:12 und 22:12 Uhr in Berlin).
-- Die Edge Function "feeds" prüft den x-cron-key und liest die Teams aus den privaten Daten des Besitzers.
select cron.unschedule('nexus-handball') where exists (select 1 from cron.job where jobname = 'nexus-handball');
select cron.schedule('nexus-handball', '12 5,21 * * *', $$
  select net.http_post(
    url := 'https://gzepowmkqbkyjthtpyxz.supabase.co/functions/v1/feeds',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select value from public.app_config where key = 'cron_key')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000)
$$);
