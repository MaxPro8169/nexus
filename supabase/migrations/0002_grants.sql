-- Neue Supabase-Projekte vergeben keine Tabellenrechte mehr automatisch.
-- Die Zeilen-Regeln (RLS) entscheiden weiterhin, wer welche Zeilen sieht.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.items to authenticated;
grant select, insert, update, delete on public.push_subs to authenticated;
grant all on public.items, public.push_subs, public.app_config to service_role;
revoke all on public.app_config from anon, authenticated;
revoke all on public.items, public.push_subs from anon;
grant execute on function public.nexus_is_owner() to authenticated, service_role;
revoke truncate, references, trigger on public.items, public.push_subs from authenticated;
revoke execute on function public.nexus_touch(), public.nexus_claim_owner() from public, anon, authenticated;
